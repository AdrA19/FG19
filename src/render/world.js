import * as THREE from 'three';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, BOX_DEPTH, BOX_W, SIX_DEPTH, SIX_W,
  CIRCLE_R, PEN_SPOT, BOARD_X, BOARD_Z, BALL_R,
} from '../sim/constants.js';

// Pitch texture: x in [-EXT_X, EXT_X], z in [-EXT_Z, EXT_Z]
const EXT_X = HALF_L + 10;
const EXT_Z = HALF_W + 8;
const PPM = 16; // pixels per metre

function pitchTexture(renderer) {
  const W = Math.round(EXT_X * 2 * PPM), H = Math.round(EXT_Z * 2 * PPM);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (x) => (x + EXT_X) * PPM;
  const Z = (z) => (z + EXT_Z) * PPM;
  g.fillStyle = '#2f7a35';
  g.fillRect(0, 0, W, H);
  // Mowing stripes
  const stripes = 18;
  const sw = (HALF_L * 2) / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#36873b' : '#2e7633';
    g.fillRect(X(-HALF_L + i * sw), Z(-HALF_W - 3), sw * PPM, (HALF_W * 2 + 6) * PPM);
  }
  // Subtle noise
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.6;
  }
  g.putImageData(img, 0, 0);

  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 0.12 * PPM;
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * PPM, (z1 - z0) * PPM);
  rect(-HALF_L, -HALF_W, HALF_L, HALF_W);
  g.beginPath(); g.moveTo(X(0), Z(-HALF_W)); g.lineTo(X(0), Z(HALF_W)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), CIRCLE_R * PPM, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'white';
  const dot = (x, z, r = 0.2) => { g.beginPath(); g.arc(X(x), Z(z), r * PPM, 0, Math.PI * 2); g.fill(); };
  dot(0, 0, 0.25);
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    if (s < 0) { rect(gx, -BOX_W / 2, gx + BOX_DEPTH, BOX_W / 2); rect(gx, -SIX_W / 2, gx + SIX_DEPTH, SIX_W / 2); }
    else { rect(gx - BOX_DEPTH, -BOX_W / 2, gx, BOX_W / 2); rect(gx - SIX_DEPTH, -SIX_W / 2, gx, SIX_W / 2); }
    const px = gx - s * PEN_SPOT;
    dot(px, 0);
    // Penalty arc (outside the box only)
    const a = Math.acos((BOX_DEPTH - PEN_SPOT) / CIRCLE_R);
    g.beginPath();
    if (s < 0) g.arc(X(px), Z(0), CIRCLE_R * PPM, -a, a);
    else g.arc(X(px), Z(0), CIRCLE_R * PPM, Math.PI - a, Math.PI + a);
    g.stroke();
    // Corner arcs
    for (const t of [-1, 1]) {
      g.beginPath();
      const cx = X(gx), cz = Z(t * HALF_W);
      const start = s < 0 ? (t < 0 ? 0 : -Math.PI / 2) : (t < 0 ? Math.PI / 2 : Math.PI);
      g.arc(cx, cz, 1 * PPM, start, start + Math.PI / 2);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function crowdTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1e26'; g.fillRect(0, 0, 512, 256);
  const cols = ['#c93030', '#2457c5', '#e6e6e6', '#f2c230', '#3a3a3a', '#d65b9b', '#43a047', '#7a4f2b', '#f0d0a0'];
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 512; x += 6) {
      if (Math.random() < 0.12) continue;
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      g.fillRect(x + Math.random() * 2, y + Math.random() * 2, 4, 5);
      g.fillStyle = '#e0b48a';
      g.fillRect(x + 1 + Math.random(), y - 1, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function boardTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 64);
  g.fillStyle = fg;
  g.font = 'bold 38px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ballTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#16181d';
  for (let i = 0; i < 12; i++) {
    const x = (i % 6) * 44 + (i >= 6 ? 22 : 0) + 10, y = i < 6 ? 34 : 94;
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 11);
    }
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1426');
  scene.fog = new THREE.Fog('#0b1426', 140, 320);

  // Lights: night match under floodlights
  const hemi = new THREE.HemisphereLight('#bcd3ff', '#28401f', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(-30, 60, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -35; sc.right = 35; sc.top = 35; sc.bottom = -35; sc.near = 10; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#9fb8ff', 0.6);
  fill.position.set(40, 40, -30);
  scene.add(fill);

  // Ground
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTexture(renderer), roughness: 0.95, metalness: 0 });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(EXT_X * 2, EXT_Z * 2), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#2a3b2a', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02;
  scene.add(apron);

  // Goals
  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
  const netMat = new THREE.LineBasicMaterial({ color: '#e8eef5', transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    const goal = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(POST_R, POST_R, GOAL_H, 12);
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(gx, GOAL_H / 2, z);
      post.castShadow = true;
      goal.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GOAL_W + POST_R * 2, 12), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, GOAL_H, 0);
    bar.castShadow = true;
    goal.add(bar);
    // Net as a line grid: back, roof, sides.
    const pts = [];
    const bx = gx + s * GOAL_DEPTH;
    const step = 0.25;
    for (let z = -GOAL_W / 2; z <= GOAL_W / 2 + 1e-6; z += step) {
      pts.push(bx, 0, z, bx, GOAL_H, z); // back verticals
      pts.push(gx, GOAL_H, z, bx, GOAL_H, z); // roof
    }
    for (let y = 0; y <= GOAL_H + 1e-6; y += step) pts.push(bx, y, -GOAL_W / 2, bx, y, GOAL_W / 2);
    for (let x = 0; x <= GOAL_DEPTH + 1e-6; x += step) {
      const xx = gx + s * x;
      pts.push(xx, GOAL_H, -GOAL_W / 2, xx, GOAL_H, GOAL_W / 2);
      for (const z of [-GOAL_W / 2, GOAL_W / 2]) pts.push(xx, 0, z, xx, GOAL_H, z);
    }
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) for (let y = 0; y <= GOAL_H + 1e-6; y += step) pts.push(gx, y, z, bx, y, z);
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    goal.add(new THREE.LineSegments(ng, netMat));
    // back frame
    const frameMat = new THREE.MeshStandardMaterial({ color: '#cfd6dd' });
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, GOAL_DEPTH), frameMat);
      r.rotation.z = Math.PI / 2;
      r.position.set(gx + s * GOAL_DEPTH / 2, 0.02, z);
      goal.add(r);
    }
    scene.add(goal);
  }

  // Corner flags
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ffcf33', side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5), postMat);
    pole.position.set(sx * HALF_L, 0.75, sz * HALF_W);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), flagMat);
    flag.position.set(sx * HALF_L + 0.2, 1.35, sz * HALF_W);
    scene.add(pole, flag);
  }

  // Advertising boards (the ball bounces off these in the sim)
  const ads = [['TOUCHLINE', '#0b3d91', '#ffffff'], ['PLAY FAIR', '#1c1c1c', '#ffd21f'], ['FIRST PERSON FOOTBALL', '#b3122e', '#ffffff'], ['GRASSROOTS', '#0e6b3a', '#ffffff']];
  const boardH = 0.9;
  let ai = 0;
  const addBoard = (x, z, len, rotY) => {
    const [t, bg, fg] = ads[ai++ % ads.length];
    const mat = new THREE.MeshStandardMaterial({ map: boardTexture(t, bg, fg), emissive: '#ffffff', emissiveIntensity: 0.35, emissiveMap: null });
    mat.emissiveMap = mat.map;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, boardH, 0.15), mat);
    m.position.set(x, boardH / 2, z);
    m.rotation.y = rotY;
    scene.add(m);
  };
  for (let x = -HALF_L; x < HALF_L; x += 15) { addBoard(x + 7.5, -BOARD_Z, 14.8, 0); addBoard(x + 7.5, BOARD_Z, 14.8, Math.PI); }
  for (let z = -HALF_W; z < HALF_W; z += 17) { addBoard(-BOARD_X, z + 8.5, 16.8, Math.PI / 2); addBoard(BOARD_X, z + 8.5, 16.8, -Math.PI / 2); }

  // Stands
  const crowd = crowdTexture();
  const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 1 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.8, side: THREE.DoubleSide });
  const stand = (len, depth, height, x, z, rotY) => {
    const g = new THREE.Group();
    const tiers = 2;
    for (let t = 0; t < tiers; t++) {
      const d = depth / tiers;
      const h = height / tiers;
      const slope = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(d, h)), standMat.clone());
      slope.material.map = crowd.clone();
      slope.material.map.repeat.set(len / 24, 1.5);
      slope.material.map.needsUpdate = true;
      const ang = Math.atan2(h, d);
      slope.rotation.x = -Math.PI / 2 + ang;
      slope.position.set(0, h * t + h / 2 + 1.2, -(d * t + d / 2));
      g.add(slope);
      const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 0.3), concrete);
      front.position.set(0, h * t + 0.6, -(d * t));
      g.add(front);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, height + 4, 1), concrete);
    back.position.set(0, (height + 4) / 2, -depth - 0.5);
    g.add(back);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(len, depth + 6), roofMat);
    roof.rotation.x = Math.PI / 2 - 0.12;
    roof.position.set(0, height + 6, -depth / 2 + 1);
    g.add(roof);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  stand(HALF_L * 2 + 20, 24, 18, 0, -(BOARD_Z + 4), 0);
  stand(HALF_L * 2 + 20, 24, 18, 0, BOARD_Z + 4, Math.PI);
  stand(HALF_W * 2 + 20, 20, 15, -(BOARD_X + 5), 0, Math.PI / 2);
  stand(HALF_W * 2 + 20, 20, 15, BOARD_X + 5, 0, -Math.PI / 2);

  // Floodlight towers
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6dd', emissiveIntensity: 3 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 45), concrete);
    tower.position.set(sx * (HALF_L + 22), 22.5, sz * (HALF_W + 28));
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 1), lampMat);
    lamp.position.set(sx * (HALF_L + 21), 45, sz * (HALF_W + 27));
    lamp.lookAt(0, 0, 0);
    scene.add(tower, lamp);
  }

  // Ball
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 24, 16),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 }),
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // Fake contact shadow so the ball's height reads clearly in first person.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(BALL_R * 1.2, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  scene.add(blob);

  // Pass-target ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 32),
    new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  // Controlled-player marker (for broadcast cam)
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.25, 0.45, 3),
    new THREE.MeshBasicMaterial({ color: '#ffe14d' }),
  );
  marker.rotation.x = Math.PI;
  scene.add(marker);
  // Shot aim marker (where the crosshair hits)
  const aimDot = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.2, 20),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide }),
  );
  aimDot.renderOrder = 10;
  aimDot.visible = false;
  scene.add(aimDot);

  return { scene, sun, ballMesh, blob, ring, marker, aimDot };
}
